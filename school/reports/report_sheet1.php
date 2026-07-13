<?php
include_once("../connections/connection.php");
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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS REPORT SHEETS</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select Class</td> 
                                                </tr>
      <form name="frm" action="report_sheet_p_p.php" method="post" target="blank">
                                                            
        <tr>
          <td width="16%" class="gred">Class</td> <td colspan="2"><select name="class" required = "required">
         <option value=""> --- Select Class ---</option>
        <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
       </select>
       &nbsp; <span class="gred">&nbsp;
     Classified Class:
     <select name="classgt1" >
       <option value=""> --- Classified Class ---</option>
       <?php
			
					$classquery= mysql_query("SELECT cfid, clfd from schoolinfo.classified_cls");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
       <option value="<?php  echo $classrow['cfid']; ?>">
         <?php  echo $classrow['clfd']; ?>
         </option>
       <?php
			
					}
			?>
     </select>
       </span>&nbsp; &nbsp; &nbsp; 
       Session 
       <select name="sess" required = "required">
        <option value=""> --- Select Session ---</option>
       <?php
	  
	   	$gt_ses = mysql_query("SELECT session from schoolinfo.academic_year
								ORDER by SESSION desc");
				while($rs_sess = mysql_fetch_array($gt_ses))
				{
	   ?>
       <option value="<?php echo $rs_sess['session']; ?>">  <?php echo $rs_sess['session']; ?></option>
       <?php
				}
	   ?>
       </select>
       &nbsp;&nbsp;&nbsp;
       Male <input type='radio' checked="checked" value="M" name="sex"/> 
         Female<input type='radio' value="F" sex name="sex"/>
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