<?php
include_once("../connections/connection.php");	
	session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];

////get form variables
	$code = $_GET['code'];
	$csession = $_GET['session'];
	$class = $_GET['class'];
	 
	 //
	 $qu_teacher = mysql_query("SELECT staffid from schoolinfo.system_user
							WHERE userid = '$lg_id'") or die(mysql_error());
	$teach_id = mysql_fetch_array($qu_teacher);
	$gt_teach_id = $teach_id['staffid'];
	
	
	///get all details
	$my_data = mysql_query("SELECT t2.subject_name, session, month, exer, t1.code, t3.class from schoolinfo.month_ass as t1
left JOIN schoolinfo.subject as t2 on t2.code = t1.code
left JOIN schoolinfo.class as t3 on t1.cid = t3.cid
WHERE staffid = '$gt_teach_id' and session ='$csession'") or die(mysql_error());
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Assessment</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                	
                                		<tr>
                                        
                                        		
    
                                                <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="4" style="padding:1%;">TEACHERS MONTHLY ASSESSMENT SHEET</td> </tr>
                                                            <tr>
                                                              <td colspan="4" style="color:#09C; font-weight:bold;">Please select month and enter total number os exercises</td> </tr>                       
    <?php
	if(isset($_POST['send']))
	{
	$month = $_POST['month'];
	$exe = $_POST['exer'];
	
	$chech_query = mysql_query("SELECT * from schoolinfo.month_ass
		WHERE staffid = '$gt_teach_id' and session ='$csession' and cid = '$class' and month ='$month' and code ='$code'");


	if(mysql_num_rows($chech_query) ==1)
	{
		echo "You have already entered this subject for this month";
	}
	else
	{
	$insert_query = mysql_query("insert into schoolinfo.month_ass
						(staffid,session,code,cid,month,exer)
						values('$gt_teach_id','$csession','$code','$class','$month','$exe')") or die(mysql_error());
	}
	}
	?>                                
      <form name="frm" action="" method="post">
      
      <tr>
        <td width="16%" class="gred">Month</td> 
        <td colspan="3"><select name="month" required = "required">
            	<option value=""> ------ Select Month -------</option>
                <option value="1"> January </option>
                 <option value="2">February </option>
                  <option value="3"> March</option>
                   <option value="4">April </option>
                    <option value="5"> May</option>
                     <option value="6"> June </option>
                      <option value="7"> July </option>
                       <option value="8"> August </option>
                        <option value="9"> September</option>
                         <option value="10"> October</option>
                          <option value="11"> November</option>
                           <option value="12"> December</option>
            
            </select>
            &nbsp;&nbsp;&nbsp;&nbsp;
            No. of Exercise
            <input type="text" name="exer"  />
        </td> </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td colspan="2"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                              <td width="26%"></td></tr>
           </form>
           
           
              <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
       	<td>Month</td>
        <td width="25%">Class</td>
        <td width="33%">Suject Name</td>
        <td> No. of Exercises</td>
       </tr>
       <?php
	   	while($data = mysql_fetch_array($my_data))
		{
	   
	   ?>
       <tr>
     		  <td > <?php echo $data['month']; ?>  </td>
               <td > <?php echo $data['class']; ?>  </td>
               <td ><?php   echo $data['subject_name']; ?></td>
                <td > <?php echo $data['exer'];; ?>  </td>
       </tr>
       <?php
		}
	   ?>
     
                                                          
                                                    </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                </td>

                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>