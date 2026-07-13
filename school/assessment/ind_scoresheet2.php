
<?php
include_once("../connections/connection.php");

	// get variabls
	$class = trim($_POST['class']);
	
	$csession = $_POST['session'];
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
          
                                                
                                                
                                                
                                                
                                                
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">SELECT  SUBJECT</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
      <form name="frm" action="ind_scoresheet.php" method="get">
                                                            
        <tr>
          <td width="16%" class="gred">Subject</td> <td colspan="2">
          <input type="hidden" name="session" value="<?php echo $csession;?>" />
          <input type="hidden" name="class" value="<?php  echo $class;?>" />
      <select name="code" required = "required">
      		<option value=""> -- Select Subject --</option>
            <?php
				$qusubject = mysql_query("SELECT distinct(t1.code), t2.subject_name from schoolassess.assessment as t1
										left JOIN schoolinfo.subject as t2 on t2.code = t1.code
										WHERE t1.cid = '$class' and session ='$csession'");
				while($rwsubject = mysql_fetch_array($qusubject))
				{
			
			?>
            <option value="<?php echo $rwsubject['code']; ?>"> <?php echo $rwsubject['subject_name']; ?></option>
           <?php
				}
		   ?>
           
      </select> &nbsp;</td></tr>
         
          
   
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