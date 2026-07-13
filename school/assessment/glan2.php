<?php
include_once("../connections/connection.php");	

//get form variables
	$studid = $_GET['regno'];
	$level = $_GET['lv'];
	
	$qu_st = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.class, t2.cid, t1.levelid  from schoolinfo.student_tb as t1
										left JOIN schoolinfo.class as t2 on t2.cid = t1.class
										WHERE studid = '$studid'") or die(mysql_error());
	$ft_st = mysql_fetch_array($qu_st);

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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">
                                           <?php
										   	echo 'NAME ==>>  '. $ft_st['name'] . '  CLASS ==>> '. $ft_st['class'];
										   
										   ?>  
                                                            </td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please select Ghanaian Language for pupil</td> </tr>                                                       
      <form name="frm" action="glan3.php" method="post">
      
      <tr>
        <td width="16%" class="gred">Ghanaian Languge</td> 
        <td colspan="2"><select name="subj">
          <option value=""> --- Select Subject ---</option>
            <?php
			
					$classquery= mysql_query("SELECT code, subject_name from schoolinfo.subject
											WHERE optional = 1 and levelid = '$level'") or die(mysql_error());
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['code']; ?>"> <?php  echo $classrow['subject_name']; ?></option>
            <?php
			
					}
			?>
          </select>
          <input type="hidden" name="studid" value="<?php  echo $studid; ?>" />
          <input type="hidden" name="class" value="<?php  echo $ft_st['cid'];?>" />
        </td> </tr>
         
          
   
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