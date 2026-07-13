
<?php
include_once("../connections/connection.php");

	// get variabls
	$class = trim($_POST['class']);
	
	$csession = $_POST['session'];
	//$dept = $_POST['dept'];
	
	//get form
	$fr_qu = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'") or die(mysql_error());
	$fr_ft = mysql_fetch_array($fr_qu);
	
	//get classified class
	//$cl_qu = mysql_query("SELECT clfd from schoolinfo.classified_class WHERE cfid = '$dept'") or die(mysql_error());
	//$cl_ft = mysql_fetch_array($cl_qu);
?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title> Assessment</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
#footer_bottom,#header { background-color:#0CC; }
</style>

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
          
                                                
                                                
                                                
                                                
                                                
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">MOCK SCORE  FORM ==&gt;&gt; (<?php  echo $fr_ft['class']; ?>)</span></td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please select subject</td> </tr>
      <form name="frm" action="ent_mork3.php" method="get">
                                                            
        <tr>
          <td width="16%" align="center" class="gred"><strong>Subject</strong></td> <td colspan="2">
          <input type="hidden" name="session" value="<?php echo $csession;?>" />
          <input type="hidden" name="class" value="<?php  echo $class;?>" />
          
      <select name="code" required = "required">
      		<option value=""> -- Select Subject --</option>
            <?php
				$qusubject = mysql_query("SELECT distinct(t1.code), t2.subject_name from schoolassess.mork as t1
										left JOIN schoolinfo.subject as t2 on t2.code = t1.code
										WHERE t1.cid = '$class' and session ='$csession'");
				while($rwsubject = mysql_fetch_array($qusubject))
				{
			
			?>
            <option value="<?php echo $rwsubject['code']; ?>"> <?php echo $rwsubject['subject_name']; ?></option>
           <?php
				}
		   ?>
           
      </select> 
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Mock Type
      
      <select name="mk" required = "required">
         <option value=""> --- Select Mork ---</option>
         
         <option value="1"> First Mork </option>
        <option value="2"> Second Mork </option>
        <option value="3"> Third Mork </option>
        <option value="4"> Fourth Mork </option>
        <option value="5"> Fifth Mork </option>
        <option value="6"> Sixth Mork </option>
        <option value="7"> Seventh Mork </option>
     </select>
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;  
     	 <strong>Male</strong>
     	 <input type='radio' checked="checked" value="M" name="sex"/> 
         <strong>Female</strong>         <input type='radio' value="F" sex name="sex"/>
      </td></tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>           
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